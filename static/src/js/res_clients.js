odoo.define('hr_xploria.client.management', function(require) {
    "use strict";
    var core = require('web.core');
    var AbstractAction = require('web.AbstractAction');
    var rpc = require('web.rpc');
    var QWeb = core.qweb;
    var ajax = require('web.ajax');
    var session = require('web.session');
    var framework = require('web.framework');




    var hrms_res_clients_tree_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            this.form_action_id = false;
            this.filter_dict = {};

            this.default_status_filter = session.is_admin ? 'True' : 'False';


            self.search_data = {
                'order': 'rp.name desc',
                'start': 0,
                'length': 10

            };
        },

        events: {

            'change input[name=employee_exit_status_group_filter]':'change_employee_exit_status_group_filter',
},

        start: function() {
            var self = this;

            self.$el.empty();
            var filter_dict ={}


            filter_dict['status_filter'] = $('input:checkbox[name=employee_exit_status_group_filter]').val() ? $('input:checkbox[name=employee_exit_status_group_filter]').val() : ''
            filter_dict['table_search'] = $('#client_filter_search').val() ? $('#client_filter_search').val() : ''

            self.search_data['search']  = filter_dict
            self.search_data['search'] = JSON.stringify(self.search_data['search']);


            rpc.query({
                model: 'res.clients',
                method: 'get_clients_data',
                args: [self.search_data],
            }).then(function(result) {



                $('.headerKeyAttributes').empty().append(QWeb.render('ClientsListTreeHeader',{ 'session': session}));
                $('.headerKeyAttributes').show();
                var totalRecords = result.recordsTotal;


                self.fields = ["name", "is_active", "company_id", "industry_id", "payment_term_days"];
                var main_search = "";
                self.$el.append(QWeb.render('ClientsTreeViewTemplate', {
                    result: result.data, 'session': session
                }));

                if(session.company_id){

					$('input:checkbox[name=employee_exit_status_group_filter]').prop('checked',true);
					self.$el.find('#employee_ftr_all').prop('checked',false);


				}
				$(document).ready(function() {

				var $table = $('#clients-table');
                if (!$.fn.dataTable.isDataTable($table)) {



                self.clients_data_table =$('#clients-table').dataTable({
                    paging: true,
                    searching: true,
                    info: true,
                   dom: 'rtip',
                    serverSide:true,
                    processing:true,
                    "bLengthChange" : false,


//                    "serverSide": true,
                    "oLanguage": {
                       "sInfo" : " Showing _START_ to _END_ of _TOTAL_ entries",
                    },
                    fnRowCallback: function(nRow, aData, iDisplayIndex) {

                        return nRow;
                    },

                    // Will show datatable info only if the record count is more than 10
                    "fnDrawCallback": function(oSettings) {

                        if (totalRecords <= 10) {$('.dataTables_paginate').hide();}
                        else{$('.dataTables_paginate').show();}
                        if(totalRecords == 0){$('.dataTables_info').hide();}
                        else{$('.dataTables_info').show();}
                    },

                    "ajax": function(data, callback, settings) {

                        var filter_dict={}
                        var searchData={}
                        var selectedStatus = [];
                        var dtsr=""
                        if (data.search.value.length > 0) {
                            dtsr = (self.$el.find('#client_filter_search').val().trim());
                            $('input:checkbox[name=employee_exit_status_group_filter]:checked').each(function(index){
                                selectedStatus[index] = $(this).val();
                            });
                            if(selectedStatus.length > 0){
                                data['search']=selectedStatus;
                                data['company_id'] = self.$el.find("#company_select_id").val();
                                var dtsr_arr = dtsr.split(',')
                                if(JSON.stringify(dtsr_arr) == JSON.stringify(filter_dict['status_filter']))
                                {
                                    dtsr='';
                                }
                            }
                            filter_dict['table_search'] = (dtsr).trim();
                            filter_dict['status_filter'] = selectedStatus
                           searchData.search = JSON.stringify(filter_dict);
                        }
                        else {
                            filter_dict['company_id'] = self.$el.find("#company_select_id").val();
                            $('input:checkbox[name=employee_exit_status_group_filter]:checked').each(function(index){
                                selectedStatus[index] = $(this).val();
                            });
                            if(selectedStatus.length > 0){
                                filter_dict['status_filter']=selectedStatus;
                            }
                            filter_dict['table_search'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        }
                        // replacing quotes to avoid issue in query
                        searchData.search = searchData.search.replace("'", "''");
                        if (self.filter_dict) {
                            $("input[aria-controls=employee_profile_tree_view_table]").val(self.filter_dict['table_search'])
                        }

                        rpc.query({
                            model: 'res.clients',
                            method: 'get_clients_data',
                            args: [searchData],
                        }).then(function(result) {


                            totalRecords = result.count;
                            var resultData = {};
                            resultData['draw'] = data['draw'];
                            resultData['recordsTotal'] = totalRecords;
                            resultData['recordsFiltered'] = totalRecords;
                            resultData['data'] = result.data;
                            callback(resultData);
                            $('[data-bs-toggle="tooltip"]').each(function() {
                                var options = {html: true, title: $(this).attr('ttitle')};
                                $(this).tooltip(options);
                            });
                        });
                    },

                    createdRow: function(row, data, index) {
                        if (self.filter_dict) {
                            $("input[aria-controls=clients-table]").val(self.filter_dict['table_search'])
                        }
                        if (!$(row).hasClass('employee_profile_tree')) {
                            var renRow = QWeb.render('clients_profile_exit_new_row', {res: data, session: session});
                            var newRow = jQuery.parseHTML(renRow)[1].cells;
                            var i = 0;
                            $(row).find('td').each(function() {
                                $(this).html(newRow[i].innerHTML);
                                $(this).attr("style",$(newRow[i]).attr("style"));
                                i++;
                            });
                            $(row).attr('id', data[0]);
                            $(row).addClass('employee_profile_tree');
                        }
                        var count = 0;
                    },

                    deferLoading: totalRecords
                });
//                 self.$el.find('.dataTables_filter input').attr("placeholder", "Search...");
//                self.$el.find('.dataTables_filter').hide();

                }
                });
//                self.$el.find('.dataTables_filter input').attr("placeholder", "Search...");
//                self.$el.find('.dataTables_filter').hide();
                $('#client_filter_search').on('keyup', function(event) {
                var search_value = $(this).val();
                self.filter_dict['table_search'] = search_value;

                var clients_table_search = self.$el.find('#clients-table').DataTable();
                clients_table_search.search(search_value).draw();
});




            });
         },

change_employee_exit_status_group_filter: function(event) {
      var self = this;

      var filter_dict = this.get_filter_values()

      var employee_profile_table = self.$el.find('#clients-table').DataTable();
      employee_profile_table.search(JSON.stringify(filter_dict)).draw();

},

get_filter_values: function(event){
    var self = this;
    var filter_dict = {}
    var selected_status = []
    self.$el.find('input:checkbox[name=employee_exit_status_group_filter]:checked').each(function(index){
        selected_status[index] = $(this).val()
    })

    filter_dict['status_filter'] = selected_status
    filter_dict['table_search'] = $('#client_filter_search').val() ? $('#client_filter_search').val() : ''

    return filter_dict

},






     });

    core.action_registry.add('hrms.res.clients.tree.view', hrms_res_clients_tree_view_action);


});