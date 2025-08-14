# -*- coding: utf-8 -*-

from odoo import api, fields, models, _
import logging
import datetime
from ast import literal_eval
import re
from io import BytesIO
import xlsxwriter
import base64
import xlrd
import pytz


class equipment_publisher(models.Model):
    _name = 'equipment.publisher'
    _description = 'Equipment Publisher'
    _rec_name = 'name'
    
    name = fields.Char('Publisher Name', required=True, translate=True)
    active = fields.Boolean("Active", default=True)
    
    @api.model
    def create_dpd_data(self, data):
        publisherObj = self.env['equipment.publisher'].search([('name', '=ilike', data['text'])], limit=1)
        if publisherObj:
            return {'id': publisherObj.id, 'text': publisherObj.name}
        else:
            publisherObj = self.env['equipment.publisher'].create({'name': data['text'].title()})
            return {'id': publisherObj.id, 'text': publisherObj.name}


class equipment_category(models.Model):
    _name = 'equipment.category'
    _description = 'Equipment Category'
    _rec_name = 'name'
    
    name = fields.Char('Category Name', required=True, translate=True)
    note = fields.Html('Comments')
    equipment_count = fields.Integer(string="Equipment", compute='_compute_equipment_count', store=False)
    active = fields.Boolean("Active", default=True)
    
    @api.model
    def create_dpd_data(self, data):
        publisherObj = self.env['equipment.category'].search([('name', '=ilike', data['text'])], limit=1)
        if publisherObj:
            return {'id': publisherObj.id, 'text': publisherObj.name}
        else:
            publisherObj = self.env['equipment.category'].create({'name': data['text'].title()})
            return {'id': publisherObj.id, 'text': publisherObj.name}
    
    def _compute_equipment_count(self):
        equipment_data = self.env['asset.equipments'].read_group([('category_id', 'in', self.ids)], ['category_id'], ['category_id'])
        mapped_data = dict([(m['category_id'][0], m['category_id_count']) for m in equipment_data])
        for category in self:
            category.equipment_count = mapped_data.get(category.id, 0)
    

class asset_equipments(models.Model):
    _name = 'asset.equipments'
    _description = 'Asset Equipments'
    _rec_name = 'name'
    
    name = fields.Char('Equipment Name', required=True, translate=True)
    category_id = fields.Many2one('equipment.category', string='Equipment Category', required=True)
    note = fields.Html('Comments', translate=True)
    publisher_id = fields.Many2one('equipment.publisher', string='Equipment Publisher')
    serial_no = fields.Char('Serial Number', copy=False, required=True)
    equipment_asset_id = fields.Char('Asset ID', copy=False, required=True)
    warranty_date = fields.Date('Warranty Expiration Date')
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    model = fields.Char('Model')
    cost = fields.Float('Cost')
    equipment_assign_to = fields.Selection(
        [('department', 'Department'), ('employee', 'Employee'), ('other', 'Other')],
        string='Used By',
        required=True,
        default='employee')
    is_active = fields.Boolean('Active', default=True)
    employee_equipment_ids = fields.One2many("employee.asset.equipment.data", "asset_id", "Employee Assets")
    partner_id = fields.Many2one('res.partner', string='Provided By', domain="[('is_company', '=', True)]")
    status = fields.Selection(
        [('Allocated', 'Allocated'), ('Not Allocated', 'Not Allocated')],
        string='Status', default="Not Allocated"
        )
    device_status = fields.Selection(
        [('Working', 'Working'), ('Not Working', 'Not Working')],
        string='Working Status', default="Working"
        )
    _sql_constraints = [
        ('serial_no_uniq', 'unique (serial_no)', "Serial Number must be unique, already assets exists with same Serial Number."),
    ]
    
    def write(self, vals):
        # cr = self.env.cr
        # record_id = self.id
        # self.create_asset_audit_trail(record_id,vals)
        asset_equipments_obj = super(asset_equipments, self).write(vals)
        return asset_equipments_obj
    
    @api.model
    def delete_equipment_asset(self, asset_id):
        # cr = self._cr
        self.env['employee.asset.equipment.audit'].search([('asset_id', '=', int(asset_id))]).unlink()
        self.env['employee.asset.equipment.data'].search([('asset_id', '=', int(asset_id))]).unlink()
        self.env['asset.equipments'].browse(int(asset_id)).unlink()
        return True
    
    @api.model
    def import_uploaded_assets(self, data):
        # cr = self._cr
        excel_file = base64.decodebytes(bytes(data['fileObj'], 'utf-8'))
        wbk = xlrd.open_workbook(file_contents=excel_file)
        sheet = wbk.sheet_by_index(0)
        row_length = sheet.nrows
        col_length = sheet.ncols
        headings = [str(cell.value) for cell in sheet.row(0)]
        finalDictlist = []
        # employee_assets_model = self.env['asset.equipments']
        for row in range(1, row_length):
            row_data = []
            for col in range(0, col_length):
                row_data.append(sheet.cell_value(row, col))
            finalDictlist.append({headings[i]: row_data[i] for i in range(len(headings))})
        for finalDict in finalDictlist:
            dataDict = {}
            allocationDict = {}
            dataEmpObj = None
            for index, (key, value) in enumerate(finalDict.items()):
                if key == 'Employee ID' and value:
                    if isinstance(value, float):
                        value = str(int(value))
                    empObj = self.env['employee.profile'].search([('employee_internal_id', '=', value.strip())])
                    if empObj:
                        dataEmpObj = empObj
                        allocationDict['employee_id'] = empObj.id
                        allocationDict['allocate_date'] = empObj.date_of_joining
                elif key == 'Allocated Date':
                    if value:
                        if isinstance(value, str):
                            allocationDict['allocate_date'] = datetime.datetime.strptime(value, '%d/%m/%Y')
                        else:
                            allocationDict['allocate_date'] = xlrd.xldate.xldate_as_datetime(value, wbk.datemode)
                        # allocationDict['allocate_date'] = value
                    elif 'allocate_date' not in allocationDict:
                        allocationDict['allocate_date'] = datetime.datetime.utcnow()
                elif key == 'Expiration Date':
                    if value:
                        if isinstance(value, str):
                            dataDict['warranty_date'] = datetime.datetime.strptime(value, '%d/%m/%Y')
                        else:
                            dataDict['warranty_date'] = xlrd.xldate.xldate_as_datetime(value, wbk.datemode)
                elif key == 'Category':
                    if value:
                        # dataDict['category'] = value
                        catObj = self.env['equipment.category'].search([('name', '=ilike', value)], limit=1)
                        if catObj:
                            dataDict['category_id'] = catObj.id
                        else:
                            catObj = self.env['equipment.category'].create({'name': value.title()})
                            dataDict['category_id'] = catObj.id
                elif key == 'Publisher':
                    if value:
                        # dataDict['publisher'] = value
                        publisherObj = self.env['equipment.publisher'].search([('name', '=ilike', value)], limit=1)
                        if publisherObj:
                            dataDict['publisher_id'] = publisherObj.id
                        else:
                            publisherObj = self.env['equipment.publisher'].create({'name': value.title()})
                            dataDict['publisher_id'] = publisherObj.id
                elif key == 'Provided By':
                    if value:
                        providerObj = self.env['res.partner'].search([('name', '=ilike', value), ('is_company', '=', True)], limit=1)
                        if providerObj:
                            dataDict['partner_id'] = providerObj.id
                elif key == 'Equipment Name':
                    if value:
                        dataDict['name'] = value
                elif key == 'Model':
                    if value:
                        dataDict['model'] = value
                elif key == 'Cost':
                    if value:
                        dataDict['cost'] = value
                elif key == 'Notes':
                    if value:
                        dataDict['note'] = value
                elif key == 'Serial Number/Asset ID':
                    if value:
                        if isinstance(value, float):
                            dataDict['serial_no'] = str(int(value))
                        else:
                            dataDict['serial_no'] = value
            logging.info('dataDict')
            logging.info(dataDict)
            logging.info('allocationDict')
            logging.info(allocationDict)
            self.create_assets(dataDict, allocationDict)

    def create_assets(self, dataDict, allocationDict):
        # cr = self._cr
        assetObj = self.env['asset.equipments'].create(dataDict)
        if 'employee_id' in allocationDict and allocationDict['employee_id']:
            self.env['employee.asset.equipment.data'].create_record({'equip_id': assetObj.id, 'emp_id': allocationDict['employee_id'], 'allocate_date': allocationDict['allocate_date']})
            assetObj.write({'status': 'Allocated'})
        return True
    
    def download_employee_import_asset_template(self):
        # cr = self._cr
        file_data = BytesIO()
        wbk = xlsxwriter.Workbook(file_data, {'default_date_format': 'dd/mm/yyyy'})
        sheet1 = wbk.add_worksheet("Assets Details")
        sheet1.show_grid = False
        
        headers_style_dict_center = {'border': 1, 'bg_color': '#707070', 'bold': True, 'text_wrap': True, 'valign': 'vcenter', 'align': 'center',
                                     'indent': 0, 'font_size': 10, 'font_color': '#ffffff', 'font_name': 'Arial'}
        # normal_no_border_dict = {'border': 0, 'text_wrap': True, 'valign': 'vleft'}
        number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 0}
        
        header_format = wbk.add_format(headers_style_dict_center)
        # normal_style = wbk.add_format(normal_no_border_dict)
        number_style = wbk.add_format(number_dict)
        
        number_style.num_format = '##,##,##,##,##,###0.00'
        
        col_start = 0
        # col_num = 10
        
        sheet1.write(col_start, 0, "Equipment Name", header_format)
        sheet1.write(col_start, 1, "Category", header_format)
        sheet1.write(col_start, 2, "Provided By", header_format)
        sheet1.write(col_start, 3, "Publisher", header_format)
        sheet1.write(col_start, 4, "Expiration Date", header_format)
        sheet1.write(col_start, 5, "Model", header_format)
        sheet1.write(col_start, 6, "Serial Number/Asset ID", header_format)
        sheet1.write(col_start, 7, "Cost", header_format)
        sheet1.write(col_start, 8, "Notes", header_format)
        sheet1.write(col_start, 9, "Employee ID", header_format)
        sheet1.write(col_start, 10, "Allocated Date", header_format)
        
        sheet1.set_column(0, 10, 25)

        wbk.close()
        # advice = ('Save this document to a .xlsx file.')
        out = file_data.getvalue()
        return base64.encodestring(out)
    
    def create_asset_audit_trail(self, ids, vals):
        # cr = self.env.cr
        uid = self.env.uid
        # context = self.env.context
        value_from = False
        value_to = False
        field_description = False

        if isinstance(ids, (int, float, complex)):
            self_obj = self.browse(ids)
        elif isinstance(ids, (tuple, list, dict, set)):
            self_obj = self.browse(ids[0])

        ir_model = self.env['ir.model']
        ir_model_fields = self.env['ir.model.fields']
        employee_asset_audit_trail = self.env['employee.asset.equipment.audit']

        model_id = ir_model.search([('model', '=', 'asset.equipments')])
        # audit_trail_vals = {}

        for field in vals:
            model_fields_ids = ir_model_fields.search([('model', '=', 'asset.equipments'), ('model_id', '=', model_id.id), ('name', '=', field), ('ttype', '!=', 'one2many'), ('ttype', '!=', 'many2many')])
            if model_fields_ids:
                model_fields_obj = ir_model_fields.browse(model_fields_ids[0].id)
                field_description = model_fields_obj.field_description
                ttype = model_fields_obj.ttype
                value_from_obj = eval('self.'+str(field))
                value_from = eval('self.'+str(field))
                if ttype == 'many2one':
                    relation = model_fields_obj.relation
                    if vals[field]:
                        value_to_obj = eval("self.env['"+str(relation)+"'].browse("+str(vals[field])+")")
                        if value_to_obj and relation == 'res.users':
                            if value_from_obj:
                                value_from = str(value_from_obj.name)+"("+str(value_from_obj.login)+")"
                            value_to = str(value_to_obj.name)+"("+str(value_to_obj.login)+")"
                        elif value_to_obj:
                            if value_from_obj:
                                value_from = value_from_obj.name
                            value_to = value_to_obj.name
                        else:
                            value_to = ''
                    else:
                        if relation == 'res.users':
                            if value_from_obj:
                                value_from = str(value_from_obj.name)+"("+str(value_from_obj.login)+")"
                            value_to = False
                        else:
                            if value_from_obj:
                                value_from = value_from_obj.name
                            value_to = False
                elif ttype == 'date':
                    if value_from_obj:
                        value_from = value_from.strftime("%d/%m/%Y")
                    if vals[field]:
                        if isinstance(vals[field], str):
                            vals[field] = datetime.datetime.strptime(vals[field], '%Y-%m-%d')
                        value_to = vals[field].strftime("%d/%m/%Y")
                elif ttype == 'datetime':
                    if value_from_obj:
                        # value_from = eval('self.'+str(field))
                        dateutc = pytz.timezone('UTC').localize(value_from)
                        dateeastern = dateutc.astimezone(pytz.timezone('US/Eastern'))
                        value_from = dateeastern.strftime("%d/%m/%Y"+',%H:%M:%S')
                    if vals[field]:
                        value_to = vals[field]
                        dateutc = pytz.timezone('UTC').localize(value_to)
                        dateeastern = dateutc.astimezone(pytz.timezone('US/Eastern'))
                        value_to = dateeastern.strftime("%d/%m/%Y"+',%H:%M:%S')
                elif ttype == 'integer':
                    value_to = int(vals[field] or 0)
                elif ttype == 'float':
                    value_to = float(vals[field] or 0.0)
                elif ttype != 'binary':
                    value_to = vals[field]
                   
                user_id = uid
                last_modified_datetime = datetime.datetime.utcnow()
                if field_description == 'Working Status':
                    if value_from != value_to:
                        if not ttype == 'boolean':
                            if not value_from:
                                value_from = ''
                            if not value_to:
                                value_to = ''
                        audit_trail_vals = {
                                'asset_id': self_obj.id,
                                'field_description': field_description,
                                'value_from': value_from,
                                'value_to': value_to if not value_to or ttype == 'boolean' else '',
                                'user_id': user_id,
                                'last_modified_datetime': last_modified_datetime,
                                'remarks': vals.get('remarks', '')
                        }
                        if value_from == '' and value_to == '':
                            pass
                        else:
                            employee_asset_audit_trail.create(audit_trail_vals)
                value_from = False
                value_to = False
                field_description = False
        return True

    @api.model
    def update_equipment_status_data(self, data):
        asset_id = data['asset_id']
        assetObj = self.env['asset.equipments'].browse(int(asset_id))
        oldstatus = assetObj.device_status
        last_modified_datetime = datetime.datetime.utcnow()
        assetObj.write({"device_status": data['status']})
        audit_trail_vals = {
                'asset_id': int(asset_id),
                'field_description': 'Device Status',
                'value_from': oldstatus,
                'value_to': data['status'],
                'user_id': self.env.user.id,
                'last_modified_datetime': last_modified_datetime,
                'remarks': data['comments']
        }
        self.env['employee.asset.equipment.audit'].create(audit_trail_vals)
        return True

    @api.model
    def create(self, vals):
        # cr = self._cr
        if 'equipment_asset_id' not in vals:
            seq_ids = self.env['ir.sequence'].search([('code', '=', 'employee.asset.sequence')])
            vals['equipment_asset_id'] = seq_ids.next_by_id().replace('[[COMPANY_NAME]]', self.env.user.company_id.name)
        res = super(asset_equipments, self).create(vals)
        return res
    
    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        # ids = self.ids
        # cr = self.env.cr
        # context = self.env.context
        result = super(asset_equipments, self).read(fields=fields, load=load)
        for exp in result:
            if 'warranty_date' in exp and exp['warranty_date']:
                exp['warranty_date'] = exp['warranty_date'].strftime("%d/%m/%Y")
        return result
    
    @api.model
    def get_asset_allocations(self, asset_id):
        asset_allocations = []
        if asset_id:
            asset_allocations = self.env['employee.asset.equipment.data'].search_read([('asset_id', '=', int(asset_id))], order="id DESC")
        return asset_allocations
    
    @api.model
    def get_asset_audits(self, asset_id):
        asset_audits = []
        if asset_id:
            asset_audits = self.env['employee.asset.equipment.audit'].search_read([('asset_id', '=', int(asset_id))], order="id DESC")
        return asset_audits
    
    @api.model
    def get_employee_asset_details(self, employee_id):
        asset_audits = []
        if employee_id:
            asset_audits = self.env['employee.asset.equipment.data'].search_read([('employee_id', '=', int(employee_id)), ('is_active', '=', True)], order="id DESC")
            for asset_audit in asset_audits:
                asset_audit['asset_id'] = list(asset_audit['asset_id'])
                asset_audit['asset_id'].append(self.env['asset.equipments'].browse(asset_audit['asset_id'][0]).serial_no)
        return asset_audits
        
    @api.model
    def save_equipment_assets_data(self, data):
        # cr = self._cr
        if 'warranty_date' in data and data['warranty_date']:
            data['warranty_date'] = datetime.datetime.strptime(data['warranty_date'], "%d/%m/%Y")
        else:
            data['warranty_date'] = False 
        if 'id' in data and data['id']:
            self.env['asset.equipments'].browse(data['id']).write(data)
            record_id = data['id']
        else:
            assetObj = self.env['asset.equipments'].create(data)
            record_id = assetObj.id
        return record_id
    
    @api.model
    def get_employee_asset_data(self, data):
        # cr = self._cr
        # uid = self.env.uid
        queryCondition = "" 
        # queryOrder = ""
        if not data:
            data = dict()
        query = """
            SELECT ae.id, ae.name equipment_name, CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name) employee_name, 
            COALESCE(to_char(eaed.allocate_date,'DD/MM/YYYY'), '') allocated_date, COALESCE(ae.serial_no, '') serial_number, 
            aec.name category_name, 
            COALESCE(ae.status, 'Not Allocated') status, COALESCE(ae.device_status, 'Working') device_status,
            (SELECT remarks FROM employee_asset_equipment_audit
            WHERE asset_id = ae.id
            ORDER BY id DESC LIMIT 1) not_working_status, ae.equipment_asset_id
            FROM asset_equipments ae
            LEFT JOIN employee_asset_equipment_data eaed ON eaed.asset_id = ae.id AND eaed.is_active=true
            LEFT JOIN employee_profile ep ON ep.id = eaed.employee_id
            LEFT JOIN equipment_category aec ON aec.id = ae.category_id
            WHERE 1=1 
        """
        query = query + ' %(where)s'
        search_data = self.env['asset.equipments']._search([])
        prefix_term = lambda prefix, term: ('%s %s' % (prefix, term)) if term else ''
        if not isinstance(search_data, int) and not isinstance(search_data, list):
            from_clause, where_clause, where_clause_params = search_data.get_sql()
            where_str = where_clause and ("  %s" % where_clause) or ''
            where_clause = where_clause.replace(from_clause, 'ae')
            where_clause = "and "+where_clause if where_clause else where_clause
            if where_clause_params and where_clause_params[0] and not isinstance(where_clause_params[0], int):
                if isinstance(where_clause_params[0], int):
                    where_clause_params = where_clause_params[0]
                else:
                    where_clause_params = where_clause_params[0][0]
                where_clause = where_clause.replace('IN %s', '= %s')
                query = query % {'where': prefix_term('', where_clause)}
                query = query % where_clause_params
            else:
                query = query % {'where': prefix_term('', where_clause)}
                query = query % tuple(where_clause_params)
        if 'search' in data:
            search_dict = data['search']
            if re.match(r'({).*(})$', search_dict) and len(literal_eval(search_dict)) >= 1:
                queryCondition = ''
                filter_dict = literal_eval(search_dict)
                if 'global_search_value' in filter_dict and filter_dict['global_search_value']:
                    queryCondition += ''' and (ae.name::text ilike '%s'
                        OR CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name)::text ilike '%s'
                        OR CONCAT_WS(' ', ep.first_name, ep.last_name)::text ilike '%s'
                        OR to_char(eaed.allocate_date,'DD/MM/YYYY') ilike '%s'
                        OR ae.device_status::text ilike '%s'
                        OR ae.serial_no::text ilike '%s'
                        OR ae.equipment_asset_id::text ilike '%s'
                        OR aec.name::text ilike '%s'
                        OR ae.status::text ilike '%s' )
                    ''' % ('%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%')
                if "employee_id" in filter_dict and filter_dict['employee_id']:
                    queryCondition += '''  AND ep.id = {0}'''.format(filter_dict['employee_id'])
                if 'status_filter' in filter_dict and filter_dict['status_filter']:
                    status_filter = filter_dict['status_filter']
                    if 'All' in status_filter:
                        status_filter = ['Working']
                    if status_filter:
                        queryCondition += ''' AND ( '''
                        if 'Allocated' in status_filter:
                            queryCondition += ''' (ae.status = 'Allocated' and ae.device_status = 'Working') or'''
                        if 'Working' in status_filter:
                            queryCondition += ''' (ae.device_status = 'Working') or'''
                        if 'Not Allocated' in status_filter:
                            queryCondition += ''' ((ae.status = 'Not Allocated' or ae.status is null) and ae.device_status = 'Working') or'''
                        if 'Not Working' in status_filter:
                            queryCondition += ''' (ae.device_status = 'Not Working') or'''
                        queryCondition = queryCondition.strip(' or')
                        queryCondition += ''' ) '''
        if not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            queryCondition += ' AND ep.user_id = {0}'.format(self.env.user.id)
        if data['length'] == -1:
            queryOrder = ''' ORDER BY %s  OFFSET %s  ''' % (data['order'], data['start'])
        else:
            queryOrder = ''' ORDER BY %s  OFFSET %s LIMIT %s ''' % (data['order'], data['start'], data['length'])
        data = self.execute_tree_view(query, queryCondition, queryOrder)
        form_action_id = self.env['ir.actions.client'].sudo().search([('tag', '=', 'hrms.employees.assets.form.view'), ('context', '=', '{}')])
        data['form_action_id'] = form_action_id.id if form_action_id else False
        return data
    
    @api.model
    def execute_tree_view(self, query, queryCondition, queryOrder):
        cr = self.env.cr
        # result = {}
        cr.execute('''select count(*) from ('''+query+queryCondition+''')main''')
        count = cr.fetchone()
        cr.execute(query+queryCondition+queryOrder) 
        data = cr.fetchall()
        result = {'count': count and count[0],
                  'data': data}
        return result
    
    @api.model
    def allocate_employee_assets(self, ids, employee_id):
        if ids:
            for id in ids:
                self.env['asset.equipments'].browse(int(id)).write({'status': 'Allocated'})
                self.env['employee.asset.equipment.data'].create_record({'equip_id': id, 'emp_id': employee_id})
            self.send_allocation_email(ids, employee_id)
            # self.send_deallocation_email(ids)
        return True
    
    @api.model
    def deallocate_employee_assets(self, ids):
        deallocated_ids = {}
        if ids:
            for id in ids:
                self.env['asset.equipments'].browse(int(id)).write({'status': 'Not Allocated'})
                assetObj = self.env['employee.asset.equipment.data'].search([('asset_id', '=', id), ('is_active', '=', True)])
                if assetObj:
                    assetObj.write({'is_active': False, 'deallocate_date': datetime.datetime.now(), 'deallocated_by': self.env.user.id})
                    if assetObj.employee_id.id in deallocated_ids:
                        deallocated_ids[assetObj.employee_id.id].append(id)
                    else:
                        deallocated_ids[assetObj.employee_id.id] = [id]
            self.send_deallocation_email(deallocated_ids)
        return True

    def send_allocation_email(self, ids, emp_id):
        dataObj = {}
        mail_corres_obj = self.env['employee.mail.correspondence']
        empObj = self.env['employee.profile'].browse(int(emp_id))
        assetsObj = self.env['asset.equipments'].browse(ids)
        dataObj.update({'empObj': empObj, 'assetsObj': assetsObj})
        employee_asset_allocation_template = self.env['email.template'].search_read([('name', '=', 'Asset Allocation Email')], ['email_subject', 'email_body'])
        if employee_asset_allocation_template and employee_asset_allocation_template[0]:
            email_body = employee_asset_allocation_template[0]['email_body']
            email_subject = employee_asset_allocation_template[0]['email_subject']
            email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Asset Allocation Email')
            email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Asset Allocation Email')
            mail_corres_obj.send_automated_email(email_subject, email_body, empObj.email, '', empObj, trackAudit=False)
        else:
            logging.info('Configure Email Template name as - "Asset Allocation Email"')
        return True

    def send_deallocation_email(self, asset_ids):
        for asset_id in asset_ids:
            dataObj = {}
            mail_corres_obj = self.env['employee.mail.correspondence']
            empObj = self.env['employee.profile'].browse(int(asset_id))
            assetsObj = self.env['asset.equipments'].browse(asset_ids[asset_id])
            dataObj.update({'empObj': empObj, 'assetsObj': assetsObj})
            employee_asset_allocation_template = self.env['email.template'].search_read([('name', '=', 'Asset De-Allocation Email')], ['email_subject', 'email_body'])
            if employee_asset_allocation_template and employee_asset_allocation_template[0]:
                email_body = employee_asset_allocation_template[0]['email_body']
                email_subject = employee_asset_allocation_template[0]['email_subject']
                email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Asset De-Allocation Email')
                email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Asset De-Allocation Email')
                mail_corres_obj.send_automated_email(email_subject, email_body, empObj.email, '', empObj, trackAudit=False)
            else:
                logging.info('Configure Email Template name as - "Asset De-Allocation Email"')
        return True
    
    @api.model
    def get_asset_management_details(self, ip_data):
        # cr = self._cr
        data = dict()
        data['employee_asset_obj'] = []
        # user_company_id = self.env.user.company_id.id
        employee_asset_id = ip_data.get('employee_asset_id', False)
        if employee_asset_id:
            data['employee_asset_obj'] = self.env['asset.equipments'].search_read([('id', '=', int(employee_asset_id))])
        return data
    
    
class employee_asset_equipment_data(models.Model):
    _name = 'employee.asset.equipment.data'
    _description = 'Employee Assets Equipment'
    _rec_name = 'employee_id'
    
    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    asset_id = fields.Many2one("asset.equipments", "Asset", required=True)
    allocate_date = fields.Date('Allocated Date',  required=True)
    deallocate_date = fields.Date('De-Allocated Date')
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    allocated_by = fields.Many2one("res.users", "Allocated By")
    deallocated_by = fields.Many2one("res.users", "De-Allocated By")
    is_active = fields.Boolean("Active", default=True)
    
    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        # ids = self.ids
        # cr = self.env.cr
        # context = self.env.context
        result = super(employee_asset_equipment_data, self).read(fields=fields, load=load)
        for exp in result:
            if 'allocate_date' in exp and exp['allocate_date']:
                exp['allocate_date'] = exp['allocate_date'].strftime("%d/%m/%Y")
            if 'deallocate_date' in exp and exp['deallocate_date']:
                exp['deallocate_date'] = exp['deallocate_date'].strftime("%d/%m/%Y")
        return result
    
    @api.model
    def create(self, vals):
        # cr = self._cr
        equipDataObj = self.env['employee.asset.equipment.data'].search([('asset_id', '=', vals['asset_id']), ('is_active', '=', True)])
        if equipDataObj:
            equipDataObj.write({'is_active': False, 'deallocate_date': datetime.datetime.now(), 'deallocated_by': self.env.user.id})
        res = super(employee_asset_equipment_data, self).create(vals)
        return res
    
    def create_record(self, data):
        if 'allocate_date' in data and data['allocate_date']:
            allocated_date = data['allocate_date']
            if isinstance(allocated_date, str):
                allocated_date = data['allocate_date']
                allocated_date = datetime.datetime.strptime(allocated_date, "%d/%m/%Y")
        else:
            allocated_date = datetime.datetime.now()
        self.env['employee.asset.equipment.data'].create({'employee_id': data['emp_id'], 
                                                          'allocate_date': allocated_date,
                                                          'allocated_by': self.env.user.id,
                                                          'asset_id': data['equip_id']})


class employee_asset_equipment_audit(models.Model):
    _name = 'employee.asset.equipment.audit'
    _description = 'Employee Assets Equipment Audit'
    _rec_name = 'asset_id'
    
    asset_id = fields.Many2one("asset.equipments", "Asset", required=True)
    field_description = fields.Char(string='Field Description', index=True)
    value_from = fields.Char(string='Value From')
    value_to = fields.Char(string='Value To')
    user_id = fields.Many2one('res.users', string='Updated User')
    last_modified_datetime = fields.Datetime(string='Updated Date Time')
    remarks = fields.Text(string='Remarks')

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        # ids = self.ids
        # cr = self.env.cr
        # context = self.env.context
        result = super(employee_asset_equipment_audit, self).read(fields=fields, load=load)
        for exp in result:
            if 'last_modified_datetime' in exp and exp['last_modified_datetime']:
                exp['last_modified_datetime'] = exp['last_modified_datetime'].strftime("%d/%m/%Y")
        return result
